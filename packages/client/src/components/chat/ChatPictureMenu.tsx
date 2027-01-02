import { useEffect, useRef, useState, type RefObject } from "react";
import { Check, Copy, Download, Ellipsis, ExternalLink, Image, Maximize2, Share, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { matchesMediaQuery, SM_UP_QUERY, TOUCH_ONLY_QUERY } from "../../hooks/use-match-media";
import {
  PICTURE_SLIDER_MIN,
  PICTURE_SLIDER_STEP,
  pictureSizeToSlider,
  pictureSliderMax,
  sliderToPictureSize,
  type ChatPictureSize,
} from "../../lib/chat-picture-size";
import {
  downloadUrlToDevice,
  prepareImageSave,
  sharePreparedImage,
  shouldUseIosImageShare,
} from "../../lib/file-download";
import { canCopyPicture, copyPicture, pictureFileName } from "../../lib/picture-actions";
import { ContextMenu, type ContextMenuItem } from "../ui/ContextMenu";
import { Slider } from "../ui/Slider";

interface ChatPictureMenuProps {
  image: HTMLImageElement;
  x: number;
  y: number;
  /** Opened by the Picture options button, so the menu grows up and left from it. */
  fromButton: boolean;
  size: ChatPictureSize;
  /** The size belongs to this picture, not to the chat. */
  own: boolean;
  controlsRef: RefObject<HTMLDivElement | null>;
  onSize: (size: ChatPictureSize) => void;
  /** The slider was let go. */
  onSizeCommit: () => void;
  /** Left out for a picture that cannot have its own size. */
  onOwnChange?: (own: boolean) => void;
  onView: () => void;
  /** Opens the message's own menu. Left out where it has none. */
  onMessageActions?: () => void;
  /** Left out for a picture that is not attached to a saved message. */
  onRemove?: () => void;
  onClose: () => void;
}

/** The menu of one chat picture: its size, then what to do with the file. A bottom sheet on phones. */
export function ChatPictureMenu({
  image,
  x,
  y,
  fromButton,
  size,
  own,
  controlsRef,
  onSize,
  onSizeCommit,
  onOwnChange,
  onView,
  onMessageActions,
  onRemove,
  onClose,
}: ChatPictureMenuProps) {
  const { t } = useTranslation();
  const src = image.src;
  const filename = pictureFileName(src);
  const [touch] = useState(() => matchesMediaQuery(TOUCH_ONLY_QUERY));
  const [phone] = useState(() => !matchesMediaQuery(SM_UP_QUERY));
  const iosShare = shouldUseIosImageShare();
  const canShare = iosShare || (touch && typeof navigator.share === "function");

  // Sharing has to start in the tap itself, so the file is fetched when the menu opens. Some websites let a page show
  // their picture but not read it: then the link is shared.
  const [prepared, setPrepared] = useState<{ file?: File; url: string } | null>(null);
  useEffect(() => {
    if (!canShare) return;
    let active = true;
    prepareImageSave(src, filename).then(
      (file) => active && setPrepared(file),
      () => active && setPrepared({ url: src }),
    );
    return () => {
      active = false;
    };
  }, [canShare, src, filename]);

  // React's onChange runs on every step of a drag; the browser's own `change` event comes once, at the end.
  const sliderRef = useRef<HTMLInputElement>(null);
  const commitRef = useRef(onSizeCommit);
  commitRef.current = onSizeCommit;
  useEffect(() => {
    const slider = sliderRef.current;
    const commit = () => commitRef.current();
    slider?.addEventListener("change", commit);
    return () => slider?.removeEventListener("change", commit);
  }, []);

  const failed = (key: string) => () => void toast.error(t(key));
  const items: ContextMenuItem[] = [
    { label: t("chat.picture.openFullScreen"), icon: <Maximize2 size="1rem" />, onSelect: onView },
  ];
  if (!iosShare) {
    items.push({
      label: t("chat.picture.download"),
      icon: <Download size="1rem" />,
      onSelect: () => void downloadUrlToDevice(src, filename).catch(failed("chat.picture.downloadFailed")),
    });
  }
  if (canShare) {
    items.push({
      label: t(iosShare ? "chat.picture.saveOrShare" : "chat.picture.share"),
      icon: <Share size="1rem" />,
      disabled: !prepared,
      onSelect: () => prepared && void sharePreparedImage(prepared).catch(failed("chat.picture.shareFailed")),
    });
  }
  if (!touch) {
    if (canCopyPicture()) {
      items.push({
        label: t("chat.picture.copy"),
        icon: <Copy size="1rem" />,
        onSelect: () =>
          void copyPicture(src).then(() => toast.success(t("chat.picture.copied")), failed("chat.picture.copyFailed")),
      });
    }
    // Browsers refuse to open a picture that is stored inside the message (a data: address) in a tab.
    if (/^https?:/.test(src)) {
      items.push({
        label: t("chat.picture.openInNewTab"),
        icon: <ExternalLink size="1rem" />,
        onSelect: () => void window.open(src, "_blank", "noopener,noreferrer"),
      });
    }
  }
  if (onMessageActions) {
    items.push({
      label: t("chat.picture.messageActions"),
      icon: <Ellipsis size="1rem" />,
      dividerBefore: true,
      onSelect: onMessageActions,
    });
  }

  if (onRemove) {
    items.push({
      label: t("ui.chat.chatmessage.removeFromMessage"),
      icon: <Trash2 size="1rem" />,
      destructive: true,
      dividerBefore: true,
      onSelect: onRemove,
    });
  }

  // What Large allows in rem, as in globals.css.
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const large = phone
    ? ([window.innerWidth / rem - 5.5, (window.innerHeight * 0.7) / rem] as const)
    : ([28, 32] as const);
  const value = pictureSizeToSlider(size, phone, image.naturalWidth / image.naturalHeight || 1, large);
  const max = pictureSliderMax(phone);
  const valueText = value === max ? t("chat.pictureSize.fullWidth") : `${value}%`;

  return (
    <ContextMenu
      x={x}
      y={y}
      align={fromButton ? "end" : "start"}
      side={fromButton ? "above" : "below"}
      items={items}
      onClose={onClose}
      autoFocus
      catchOutside
      chatStyle
      label={t("chat.picture.options")}
      header={
        <div ref={controlsRef} className="pb-1 max-sm:pointer-coarse:pt-2">
          <div className="px-2.5 pt-1.5 max-sm:pointer-coarse:px-3">
            <div className="flex items-baseline justify-between text-sm">
              <span className="font-semibold">{t("chat.pictureSize.title")}</span>
              <span className="text-[0.8125rem] tabular-nums text-[var(--muted-foreground)]" aria-hidden="true">
                {valueText}
              </span>
            </div>
            <div className="flex items-center gap-2.5 text-[var(--muted-foreground)]">
              <Image size="0.875rem" aria-hidden="true" className="shrink-0" />
              <Slider
                ref={sliderRef}
                min={PICTURE_SLIDER_MIN}
                max={max}
                step={PICTURE_SLIDER_STEP}
                value={value}
                onChange={(next) => onSize(sliderToPictureSize(next, phone))}
                aria-label={t("chat.pictureSize.title")}
                aria-valuetext={valueText}
                // The thumb shows at rest too, and has an edge on a light menu: without it the track reads as a progress bar.
                className="h-9 min-w-0 flex-1 rounded-full focus-visible:outline-2 focus-visible:outline-[var(--ring)] pointer-coarse:h-12 [--range-thumb-shadow:0_0_0_1px_rgb(0_0_0/0.2),0_1px_4px_rgb(0_0_0/0.35)]! [--range-track-color:color-mix(in_srgb,var(--foreground)_20%,transparent)]! pointer-coarse:[--range-thumb-size:1.625rem]! [&::-moz-range-thumb]:!opacity-100 [&::-webkit-slider-thumb]:!opacity-100"
              />
              <Image size="1.25rem" aria-hidden="true" className="shrink-0" />
            </div>
          </div>
          {onOwnChange && (
            <button
              type="button"
              role="checkbox"
              aria-checked={own}
              onClick={() => onOwnChange(!own)}
              className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2.5 py-1.5 max-sm:pointer-coarse:px-3 text-left text-sm outline-none transition-colors hover:bg-[var(--accent)] focus-visible:bg-[var(--accent)]"
            >
              <span
                aria-hidden="true"
                className={
                  own
                    ? "grid h-4 w-4 shrink-0 place-items-center rounded-[0.25rem] border border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                    : "h-4 w-4 shrink-0 rounded-[0.25rem] border border-[var(--muted-foreground)]"
                }
              >
                {own && <Check size="0.75rem" strokeWidth={3} />}
              </span>
              <span className="min-w-0">
                <span className="block">{t("chat.pictureSize.onlyThis")}</span>
                <span className="block text-[0.8125rem] text-[var(--muted-foreground)]">
                  {t(own ? "chat.pictureSize.onlyThisOn" : "chat.pictureSize.onlyThisOff")}
                </span>
              </span>
            </button>
          )}
        </div>
      }
    />
  );
}
